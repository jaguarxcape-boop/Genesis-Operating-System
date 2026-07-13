<?php
include_once("../connections/connection.php");
	
	//get form varaibles
	$studid = $_GET['studid'];
	$csession = $_GET['session'];
	$class = $_GET['class'];
	
	//get report sheet variables
	$query_repo = mysql_query("SELECT t1.code, t3.subject_name, t1.pclass, t1.texam, t1.total, t1.grade, t1.remarks, t1.position  
								from schoolassess.assessment as t1
								left JOIN schoolinfo.student_tb as t2 on t1.studid = t2.studid
								left JOIN schoolinfo.subject as t3 on t3.code = t1.code
								WHERE t2.studid ='$studid' and session ='$csession'");
	

	$query_student = mysql_query("SELECT t2.regno, concat(t2.lname, ' ', t2.fname, ' ', IFNULL(t2.mname, '')) as name,   t3.class 
								from schoolinfo.student_tb as t2
								left JOIN schoolinfo.class as t3 on t2.class = t3.cid
								WHERE t2.studid ='$studid'");
	$row_student = mysql_fetch_array($query_student);
	
	//get remarks
	$rmk_qu = mysql_query("SELECT t1.attendace_in, t2.attitude, t1.attid, t3.conduct, t1.conid, t4.interest,t1.inid,
							t5.remarks, t1.thid,t6.class, t1.promot, t1.housemaster
							from schoolassess.teacher_remarks as t1
							left JOIN schoolinfo.attitude_tb as t2 on t2.atid = t1.attid
							left JOIN schoolinfo.conduct_tb as t3 on t3.conid = t1.conid
							left JOIN schoolinfo.interest_tb as t4 on t4.inid = t1.inid
							left JOIN schoolinfo.teacher_comment as t5 on t5.thid = t1.thid
							left JOIN schoolinfo.class as t6 on t6.cid = t1.promot 
							WHERE studid = '$studid' and session = '$csession'") or die(mysql_error());
	$rmk_ft = mysql_fetch_array($rmk_qu);
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Promotion</title>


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
                                                    
                                               		  <tr class="me">
                                               		    <td class="ui-corner-top" colspan="7" style="padding:1%;">STUDENTS PROMOTION, CONDUCT, INTEREST</td> </tr>
                                                      <tr>
                                                        <td colspan="7" style="color:#09C; font-weight:bold;">
                                                        
        <?php   
		echo $row_student['name']. " -->> ". $row_student['regno'] . " --( " . $row_student['class'] . " )";
		
		?>
                                                        
                                                        </td> 
                                                </tr>
      <form name="frm" action="boarderconf2.php" method="post">
                                                            
        
         <tr style="background-color:#000; font-weight:bold; color:#EEE"> 
    	<td> Subject</td>
        <td width="12%">Class Score (50%)</td>
        <td width="12%"> Exam (50%)</td>
        <td width="10%"> Total (100%)</td>
        <td width="10%" align="center">Grade </td>
        <td width="11%" align="center">Position</td>
        <td width="19%"> Remarks</td>
    </tr>
    <?php
		$num = 1;
	
		while($row_assess = mysql_fetch_array($query_repo))
		{
			if($num%2 ==1)
			{
	?>
    <tr style="background-color:#DDD; font-weight:bold; "> 
    	<td> <?php  echo $row_assess['subject_name']; ?></td>
        <td width="12%" align="center"><?php  echo $row_assess['pclass']; ?> </td>
        <td width="12%" align="center"><?php  echo $row_assess['texam']; ?></td>
        <td width="10%" align="center"> <?php  echo $row_assess['total']; ?></td>
        <td width="10%" align="center"> <?php  echo $row_assess['grade']; ?></td>
        <td width="11%" align="center"> <?php  echo $row_assess['position']; ?></td>
        <td width="19%"> <?php  echo $row_assess['remarks']; ?></td>
    </tr>
    <?php
			}
			if($num%2 ==0)
			{
	?>
    <tr style="background-color:#BBB; font-weight:bold; "> 
    	<td> <?php  echo $row_assess['subject_name']; ?></td>
        <td width="12%" align="center"><?php  echo $row_assess['pclass']; ?> </td>
        <td width="12%" align="center"><?php  echo $row_assess['texam']; ?></td>
        <td width="10%" align="center"> <?php  echo $row_assess['total']; ?></td>
        <td width="10%" align="center"> <?php  echo $row_assess['grade']; ?></td>
        <td width="11%" align="center"> <?php  echo $row_assess['position']; ?></td>
        <td width="19%"> <?php  echo $row_assess['remarks']; ?></td>
    </tr>
    <?php
			}
			$num++;
		}
	?>
        
        
         <tr>
          <td colspan="7">
          <br /> 
          <hr  style=" color:#03F"/>
          
          </td></tr>
        <tr>
          <td width="26%" class="gred">Conduct</td> <td colspan="6">
         <input type="hidden" name="session" value="<?php echo $csession; ?>" />
         
         <input type="hidden" name="studid" value="<?php echo $studid; ?>" />
          <input  type="text" name="conduct" disabled="disabled" value=" <?php  echo $rmk_ft['conduct']; ?>" />
          
         
			
          
          &nbsp; &nbsp;
          Pupil's Attendance: &nbsp; &nbsp;
          <input type="text" name="attendance" size="5" maxlength="3" value="<?php  echo $rmk_ft['attendace_in'];?>" disabled="disabled" />
          </td>
          </tr>
         <tr>
          <td width="26%" class="gred">Promoted To:</td> <td colspan="6">
          
          <?php  
		  /*$qu_att = mysql_query("SELECT attitude, atid from schoolinfo.attitude_tb");
		  while($rw_att = mysql_fetch_array($qu_att))
		  {
		?>
			<option value="<?php echo $rw_att['atid']; ?>"> <?php echo $rw_att['attitude']; ?> </option>
        <?php
          }
		  */
		  ?>
          
          &nbsp; &nbsp;
          <input type="text" disabled="disabled" name="promot" value="<?php  echo  $rmk_ft['promot']; ?>"/>
          					
				

          </td>
          </tr>
          <tr>
          <td width="26%" class="gred">Interest</td> <td colspan="6">
          <input type="text" disabled="disabled" value=" <?php  echo $rmk_ft['interest'];  ?>" name="interest">
          
		
          </td>
          </tr>   
          
          <tr>
          <td width="26%" class="gred">Teacher's Remarks</td> <td colspan="6">
          
          <input type="text" disabled="disabled" value="<?php echo $rmk_ft['remarks'];  ?>" name="teacher">
          
</td></tr>
<tr>
          <td width="26%" class="gred">House Master's Remarks</td> <td colspan="6">
          
          <input type="text" size="70" value="<?php echo $rmk_ft['housemaster'];  ?>" name="house">
          
</td></tr>
   
                                    <tr id='bgg'>
                                                              <td></td> <td colspan="2">
                                                              <input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td colspan="4"></td></tr>
          </form>   
          <tr>
          <td colspan="7">
     <?php
			if(isset($_POST['send']))
			{
				
			}
	 ?>        
     </td>
     
     	</tr>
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

<!--  
1 get the class list
2. get the pupils in the class
3. use a link to selesct the dedials of each pupils and  update the promotion details of that pupils
4 update the conduct, interst, and attitude of each pupils in the class


->