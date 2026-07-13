<?php
	include_once("../connections/connection.php");
	// get student ID
		$studid = $_GET['regno'];
		
	//get current session
		$query_session = mysql_query("SELECT session, year from schoolassess.current_session");
		$gt_session = mysql_fetch_assoc($query_session);
		$csession =$gt_session['session'];
	// get name of student
		$query_student = mysql_query("SELECT t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, '')) as name,   t3.class 
								from schoolinfo.student_tb as t2
								left JOIN schoolinfo.class as t3 on t2.class = t3.cid
								WHERE t2.studid ='$studid'");
	$row_student = mysql_fetch_array($query_student);
	
	//get department id
	$qu_dept = mysql_query("SELECT distinct(studid), deptid, t2.cid from schoolassess.assessment as t1
			left JOIN schoolinfo.class as t2 on t2.cid = t1.cid
			WHERE studid = '$studid' and session = '$csession'");
	$fr_dept = mysql_fetch_array($qu_dept);
	$my_dept = $fr_dept['deptid'];
	$cl = $fr_dept['cid'];
			
	// get courses offered by department
	$qu_subject = mysql_query("SELECT * from schoolinfo.subject
								WHERE deptid = '$my_dept'");
								
	//get studnts registed courses 
	$qu_stud_coure = mysql_query("SELECT t1.code, t2.subject_name, t1.session from schoolassess.assessment as t1
								left JOIN schoolinfo.subject as t2 on t1.code = t2.code
								WHERE t1.studid = '$studid' and session = '$csession'");
									
?>


<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Assessment</title>
<style type="text/css">
.me1 td{padding:1%; font-size:13px; font-weight:bold; color:#FFF; background-color:#0CC }
</style>

<link rel="stylesheet" type="text/css" href="../style/main.css" />
<link rel="stylesheet" type="text/css" href="../style/login_style.css" />
<link rel="stylesheet" type="text/css" href="../style/css/ui-lightness/jquery-ui-1.8.16.custom.css" />
<script type="text/javascript" src="../script/js/jquery-1.6.2.min.js" ></script>
<script type="text/javascript" src="../script/js/jquery-1.7.min.js" ></script>

<script type="text/javascript" src="../script/js/jquery-ui-1.8.16.custom.min.js" ></script>




</head>

<body>
		
		<div id="container" class=" ui-widget ui-corner-all">
        
		  
                    
                    
                  
                    <div id="content">  <!--begins  content-->
                     
                                <table border="0" id="left_first_table">
                                		
                                		<tr>
        
    
                                          <td width="78%" class="main_content">
                                                	
                                                    
                                              <table class="ui-corner-all" border="0" id='mid' style="margin-top:3%;">
                                                    
                                               		  <tr class="me1">
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">EDIT SUBJECT</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">
    <?php   
		echo $row_student['name']. " -->> ". $row_student['regno'] . " --( " . $row_student['class'] . " )";
		
		?>
                                                        
                                                         </td> </tr>
      <form name="frm" action="ass_summary.php" method="post" target="_blank">
                                                            
        <tr>
          <td colspan="2" ><table width="200" border="1">
              <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
                <th width="21%" scope="col">&nbsp;</th>
                <th width="79%" scope="col">Subject</th>
              </tr>
              <?php
			  while($fetch_subject = mysql_fetch_array($qu_subject))
			  {
			  ?>
              <tr style="background-color:#DDD">
                <td>&nbsp;</td>
                <td><?php 
						$cdo = $fetch_subject['code'];
					echo "<a href='special_subject_con.php?regno=$studid&code=$cdo&csess=$csession&cl=$cl'>";
				  echo $fetch_subject['subject_name'];
				  echo "</a>";
				  ?></td>
              </tr>
              <?php
			  }
			  ?>
              
            </table></td>
          <td width="55%" ><table width="200" border="1">
            <tr style="background-color:#336; color:#EEE; font-weight:bold; font-size:14px">
              <th width="19%" scope="col">&nbsp;</th>
              <th colspan="2" scope="col">subject</th>
            </tr>
            <?php
				while($my_cuorse = mysql_fetch_array($qu_stud_coure))
				{
					$cdo1 = $my_cuorse['code'];
			?>
            <tr style="background-color:#DDD">
              <td>&nbsp;</td>
              <td width="51%"><?php  echo $my_cuorse['subject_name'];
			  			
			   ?></td>
              <td width="30%">
              <?php
			  
			  echo "<a href='special_subject_con2.php?regno=$studid&code=$cdo1&csess=$csession&cl=$cl'>";
						echo "<img src='../image/close1.png' alt='Delete' />";
						echo "</a>";
			  ?>
              
              </td>
            </tr>
            <?php
				}
				?>
            
          </table></td> 
          </tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td width="16%"></td> 
                                                              <td width="29%"><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td>
                                                        <a href="special_subject_1.php"> <input type="button" value="Back to First Page" id="send"/></a>
                                                        </td></tr>
          </form>           
                                              </table>
                                                
                                                
                                                
                                                
                                              
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                                
                                            </td>
                                                
                                                
                                                
                                                
                                            
                                        
                                        </tr>
                      </table>
                                
                                
                                
                                  
                               
          </div><!--ends main content -->
                    
                    
        
        			
                    
                    <div id="footer_top"></div>
                  
        
        
        </div>
<?php
	
	mysql_close($schoolcon);
	?>				
</body>
</html>