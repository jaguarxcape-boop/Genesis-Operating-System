<?php
include_once("../connections/connection.php");
?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>St Francis' - Fees Payment</title>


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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENT TRANSFERE IN FEES PAYMENT</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Please Enter Pupil's ID or Name of Pupil</td> 
                                                </tr>
      <form name="frm" action="" method="post">
                                                            
        <tr>
          <td width="16%" class="gred">Student ID</td> <td colspan="2"><input type="text" name="stid" size="20" /> &nbsp; 
          Surname <input type="text" name="lname" size="20" /> &nbsp; 
          First Name <input type="text" name="fname" size="20" /></td></tr>
         
          
   
                                    <tr id='bgg'>
                                                              <td></td> <td><input type='submit' class="ui-corner-all" id='send' name="send"  value='send'/></td> 
                                                        <td></td></tr>
          </form>   
          <tr>
          <td colspan="3">
     <?php
			if(isset($_POST['send']))
			{
				//get form variables
				$stid = $_POST['stid'];
				$lname = $_POST['lname'];
				$fname = $_POST['fname'];
				
				if(($stid =='') && ($fname =="") && ($lname == ""))
				{
					echo "Please make sure at least one of the fields are filled before submitting the form"; exit;
				}
				if(($stid =='') && ($fname =="") && ($lname != ""))
				{
					$query = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.level, t3.dept_name  from schoolinfo.student_tb as t1
										left JOIN schoolinfo.level as t2 on t2.levelid = t1.levelid
										left JOIN schoolinfo.department as t3 on t3.deptid = t1.deptid
										WHERE  lname like '$lname%' ");
				}
				else if (($stid =='') && ($fname !="") && ($lname == ""))
				{
					$query = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.level,t3.dept_name   from schoolinfo.student_tb as t1
										left JOIN schoolinfo.level as t2 on t2.levelid = t1.levelid
										left JOIN schoolinfo.department as t3 on t3.deptid = t1.deptid
										WHERE  fname like '$fname%'");
				}
				else if (($stid !='') && ($fname =="") && ($lname == ""))
				{
					$query = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.level, t3.dept_name   from schoolinfo.student_tb as t1
										left JOIN schoolinfo.level as t2 on t2.levelid = t1.levelid
										left JOIN schoolinfo.department as t3 on t3.deptid = t1.deptid
										WHERE regno = '$stid' ");
				}
				if(($stid =='') && ($fname !="") && ($lname != ""))
				{
					$query = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.level, t3.dept_name   from schoolinfo.student_tb as t1
										left JOIN schoolinfo.level as t2 on t2.levelid = t1.levelid
										left JOIN schoolinfo.department as t3 on t3.deptid = t1.deptid
										WHERE lname like '$lname%' or fname like '$fname%'");
				}
				if(($stid !='') && ($fname =="") && ($lname != ""))
				{
					$query = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.level,t3.dept_name   from schoolinfo.student_tb as t1
										left JOIN schoolinfo.level as t2 on t2.levelid = t1.levelid
										left JOIN schoolinfo.department as t3 on t3.deptid = t1.deptid
										WHERE regno = '$stid' or lname like '$lname%' ");
				}
				if(($stid !='') && ($fname !="") && ($lname == ""))
				{
					$query = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.level,t3.dept_name   from schoolinfo.student_tb as t1
										left JOIN schoolinfo.level as t2 on t2.levelid = t1.levelid
										left JOIN schoolinfo.department as t3 on t3.deptid = t1.deptid
										WHERE regno = '$stid'  or fname like '$fname%'");
				}
				if(($stid !='') && ($fname !="") && ($lname != ""))
				{
					$query = mysql_query("SELECT studid, regno, concat(lname, ' ', fname, ' ', IFNULL(mname, ' ')) as name, sex,
										t2.level, t3.dept_name  from schoolinfo.student_tb as t1
										left JOIN schoolinfo.level as t2 on t2.levelid = t1.levelid
										left JOIN schoolinfo.department as t3 on t3.deptid = t1.deptid
										WHERE regno = '$stid'  or fname like '$fname%' or lname like '$lname'");
				}
				
				
				if(mysql_num_rows($query)==0)
				{
						echo "Record does not exist in the database";
				}
				else
				{
				
				while($row = mysql_fetch_array($query))
				{
						$ids = $row['studid'];
					echo "<a href='set_transsferein_fees2.php?regno=$ids'>";
					echo $row['regno'] . " ----->> " . $row['name']. " ---->> ". $row['level'] . " --->> " . $row['dept_name'] . " --->> ". $row['sex']. "<br/><br/>";
					echo "</a>";
				}
				}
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