<?php
include_once("../connections/connection.php");
	$level = $_POST['level'];
	$sess = $_POST['session'];
	$st = $_POST['dstatus'];
	
	
	//echo $level ." ==== ". $sess; exit;
	
	$get_level = mysql_query("SELECT level from schoolinfo.level WHERE levelid = '$level'");
	$fetch_level = mysql_fetch_assoc($get_level);
	
	// get current session
	$query_session = mysql_query("SELECT session, year from schoolassess.current_session");
	$gt_session = mysql_fetch_assoc($query_session);
	$sch_csession =$gt_session['session'];

?>

<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
<title>Student Fees</title>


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
                                               		    <td class="ui-corner-top" colspan="3" style="padding:1%;">STUDENTS BILLING SYSTEM</td> </tr>
                                                      <tr>
                                                        <td colspan="3" style="color:#09C; font-weight:bold;">Are you sure you want to set terms fees for <?php echo $fetch_level['level']. " for the session " . $sess;  ?></td> 
                                                </tr>
     
      <form name="frm" action="set_stud_terms_fees.php" method="post">
         <tr> 
         	<td>
         	<input type="hidden" name="level" value="<?php echo $level; ?>" />
            <input type="hidden" name="session" value="<?php echo $sess; ?>" />
            <input type="hidden" name="dstatus" value="<?php echo $st; ?>" />
           
         </td>
         <td>   <input type="submit" name="send" value="Yes"  id="send" />
         		<input type="submit" name="no" value="No"  id="send" /></td>
         <td> </td>
         </tr>
          
   </form>
                                    <tr id='bgg'>
                                      
                                      
                                      
                                      
                                      <td width="16%"></td> <td>
         <?php
		 if (isset($_POST['send']))
		 {
		 	//get the level of students
			// get the class of students
			//check if fees has been set for that class
			// else select fees for that level
			//insert the fees for the students in that class
			//get form variables
			
			$level = $_POST['level'];
		 	$csession = $_POST['session'];
			$st = $_POST['dstatus'];
			
	
			$query_class = mysql_query("SELECT cid, class from schoolinfo.class WHERE levelid	='$level'")or die(mysql_error());
		 	while($row_class = mysql_fetch_array($query_class))
			{
				$class = $row_class['cid'];
				
	$check_class_fees = mysql_query("SELECT * from schoolacc.term_fees WHERE cid = '$class' and session = '$csession' and st = '$st'")or die(mysql_error());
				
				if(mysql_num_rows($check_class_fees) ==1)
				{
					//selesct fees for the class
					$query_fees_class = mysql_fetch_array($check_class_fees);
					
					
					$query_student = mysql_query("SELECT t1.studid, regno, class, t2.amount_left from schoolinfo.student_tb as t1
												left JOIN schoolacc.student_fees_list as t2 on t1.studid = t2.studid
												WHERE class = '$class' and  completed =0 and dead = 0 and transfere =0 
												and session = '$sch_csession' and daystatus = '$st'") or die(mysql_error()); 
					// get list of pupils in that class
					//$query_student = mysql_query("SELECT t1.studid, regno, class from schoolinfo.student_tb as t1
										//		WHERE class = '$class' and  completed =0 and dead = 0 and transfere =0 and daystatus = '$st'");
										
					while($fetch_student = mysql_fetch_array($query_student))
					{
					$studid = $fetch_student['studid'];
					//echo $level ." ==== 1--".$class; exit;
					//echo $studid; exit;
					$arrears = $fetch_student['amount_left'];
						//echo $level ." ==== 1".$studid; exit;
				$query = mysql_query("SELECT * from schoolacc.student_fees_list WHERE studid = '$studid' and session = '$csession' ")or die(mysql_error());
					 if(mysql_num_rows($query) ==1)
					 {
					 	echo "Student with id " .$studid . " alread exists <br/>" ;
					
					 }
					else{
					
					//fees variables
					$sch_fees = $query_fees_class['sch_fees'];
					$extra = $query_fees_class['extra_classes'];
					$comp = $query_fees_class['comp_levy'];
					$sports = $query_fees_class['sports'];
					$maintain = $query_fees_class['maintain'];
					$pta = $query_fees_class['pta'];
					$oth1 = $query_fees_class['oth1'];
					$oth2 = $query_fees_class['oth2'];
					$oth3 = $query_fees_class['oth3'];
					$oth4 = $query_fees_class['oth4'];
					$oth5 = $query_fees_class['oth5'];
					$oth6 = $query_fees_class['oth6'];
					$oth7 = $query_fees_class['oth7'];
					$oth8 = $query_fees_class['oth8'];
					$oth9 = $query_fees_class['oth9'];
					$oth10 = $query_fees_class['oth10'];
					$oth11 = $query_fees_class['oth11'];
					$oth12 = $query_fees_class['oth12'];
					
					
					// insert student fees account details
					$query_account_fees = mysql_query("insert into schoolacc.student_fees_list
						(studid, session, cid, arrears, sch_fees, extra_classes, comp_levy, sports, maintain, pta, oth1, oth2, oth3,
						oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, term_fees, total_amount, amount_left )
						values('$studid', '$csession', '$class', '$arrears', '$sch_fees', '$extra', '$comp', '$sports', 
						'$maintain', '$pta', '$oth1', '$oth2', '$oth3', '$oth4', '$oth5','$oth6', '$oth7', '$oth8', '$oth9',
						 '$oth10','$oth11','$oth12',
						 sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
						oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12,  arrears + term_fees, total_amount)
						") or die(mysql_error());
					}
					}
					
				}
				else
				{
					
					 // select fees for the level
					 //selesct fees for the class
				 	$check_class_fees1 = mysql_query("SELECT * from schoolacc.term_fees 
				 								WHERE cid = 0 and  levelid = '$level' and session = '$csession' and st = '$st'")
												or die(mysql_error());
					$query_fees_class = mysql_fetch_array($check_class_fees1);
					
					// get list of pupils in that class
					$query_student = mysql_query("SELECT t1.studid, regno, class, t2.amount_left from schoolinfo.student_tb as t1
												left JOIN schoolacc.student_fees_list as t2 on t1.studid = t2.studid
												WHERE class = '$class' and  completed =0 and dead = 0 and transfere =0 
												and session = '$sch_csession' and daystatus = '$st'")or die(mysql_error());
												
					while($fetch_student = mysql_fetch_array($query_student))
					{
						//echo $level ." ==== 1".$studid; exit;
					$studid = $fetch_student['studid'];
					$arrears =  $fetch_student['amount_left'];
					
				$query = mysql_query("SELECT * from schoolacc.student_fees_list WHERE studid = '$studid' and session = '$csession'")or die(mysql_error());
					 if(mysql_num_rows($query) ==1)
					 {
					 	echo "Student with id no class " .$studid . " alread exists <br/>" ;
					
					 }
					else{
						
					//fees variables
					$sch_fees = $query_fees_class['sch_fees'];
					$extra = $query_fees_class['extra_classes'];
					$comp = $query_fees_class['comp_levy'];
					$sports = $query_fees_class['sports'];
					$maintain = $query_fees_class['maintain'];
					$pta = $query_fees_class['pta'];
					$oth1 = $query_fees_class['oth1'];
					$oth2 = $query_fees_class['oth2'];
					$oth3 = $query_fees_class['oth3'];
					$oth4 = $query_fees_class['oth4'];
					$oth5 = $query_fees_class['oth5'];
					$oth6 = $query_fees_class['oth6'];
					$oth7 = $query_fees_class['oth7'];
					$oth8 = $query_fees_class['oth8'];
					$oth9 = $query_fees_class['oth9'];
					$oth10 = $query_fees_class['oth10'];
					$oth11 = $query_fees_class['oth11'];
					$oth12 = $query_fees_class['oth12'];
					
					
					// insert student fees account details
					
					$query_account_fees = mysql_query("insert into schoolacc.student_fees_list
						(studid, session, cid, arrears, sch_fees, extra_classes, comp_levy, sports, maintain, pta, oth1, oth2, oth3,
						oth4, oth5, oth6, oth7, oth8, oth9, oth10, oth11, oth12, term_fees, total_amount, amount_left )
						values('$studid', '$csession', '$class', '$arrears', '$sch_fees', '$extra', '$comp', '$sports', 
						'$maintain', '$pta', '$oth1', '$oth2', '$oth3', '$oth4', '$oth5','$oth6', '$oth7', '$oth8', '$oth9',
						 '$oth10','$oth11','$oth12',
						 sch_fees + extra_classes + comp_levy + sports + maintain + pta + oth1 + oth2 + oth3 +
						oth4 + oth5 + oth6 + oth7 + oth8 + oth9 + oth10 + oth11 + oth12,  arrears + term_fees, total_amount)
						") or die(mysql_error());
					}
					}
				}
			}
		 		echo "Student fees set successfully";
		 }
		 
		 // all function here 
		 function preventDuplication($stid, $csec)
		 {
			 $query = mysql_query("SELECT * from schoolacc.student_fees_list WHERE studid = '$stid' and session = '$csec'")or die(mysql_error());
			 if(mysql_num_rows($query) ==1)
			 {
			 break;
			
			 }
		 }
		 ?>
                                      
                                      
                                      
                                      
                                      </td> 
                                      <td></td></tr>
                   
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