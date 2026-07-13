<?php
include_once("../connections/connection.php");
	
	//get form varaibles
	$studid = $_GET['studid'];
	$csession = $_GET['session'];
	$class = $_GET['class'];
	$clf = $_GET['cd'];
	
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
							t5.remarks, t1.thid,t6.class, t1.promot from schoolassess.teacher_remarks as t1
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
      <form name="frm" action="promotionconfig.php" method="post">
                                                            
        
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
         <input type="hidden" name="class" value="<?php echo $class; ?>" />
         <input type="hidden" name="studid" value="<?php echo $studid; ?>" />
         <input type="hidden" name="cd" value="<?php echo $clf; ?>" />
          <select name="conduct">
          
          <?php
				 $att = $rmk_ft['conid'];
			if ($att == '')
			{
				?>
                <option value=""> ------------ Select Conduct ------------</option>
                
			<?php
                }
                else
				{
					?>
				<option value="<?php echo $rmk_ft['conid'];?>"> <?php  echo $rmk_ft['conduct'];?> </option>
            <?php
				}
			?>
		  <?php  
		  $qu_conduct = mysql_query("SELECT conid, conduct from schoolinfo.conduct_tb");
		  while($rw_con = mysql_fetch_array($qu_conduct))
		  {
		?>
			<option value="<?php echo $rw_con['conid']; ?>"> <?php echo $rw_con['conduct']; ?> </option>
        <?php
          }
		  
		  ?>
          </select>
          
          &nbsp; &nbsp;
          Pupil's Attendance: &nbsp; &nbsp;
          <input type="text" name="attendance" size="5" maxlength="3" value="<?php  echo $rmk_ft['attendace_in'];?>"  />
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
          <select name="promot">
          	<?php  $ttc =  $rmk_ft['promot'];
				
					$gt_cls = mysql_query("SELECT class, cid from schoolinfo.class WHERE cid = '$ttc'") or die("No record seen");
					
					$ft_cls = mysql_fetch_array($gt_cls);
					?>
            	<option value = "<?php echo $ft_cls['cid']; ?>"> 
                <?php  
					echo $ft_cls['class'];
				
				?> </option>
            <option value=""> Select Class</option>
            <option value="18"> Nursery  </option>
            <option value="19"> TO  REPEAT </option>
            <?php  
			switch ($class)
			{
				case 1:
				$cls =2;
				break;
				case 2:
				$cls = 3;
				break;
				case 9:
				$cls = 10;
				break;
				case 10:
				$cls = 11;
				break;
				case 11:
				$cls = 12;
				break;
				case 12:
				$cls = 13;
				break;
				case 13:
				$cls = 14;
				break;
				case 14:
				$cls = 1;
				break;
				case 15:
				$cls = 16;
				break;
				case 16:
				$cls = 9;
				break;
				case 18:
				$cls = 15;
				break;
				case 20:
				$cls = 15;
				break;
			}
			
			$qu_class = mysql_query("SELECT cid, class, levelid from schoolinfo.class WHERE cid = '$cls'");
			while($rw_class = mysql_fetch_array($qu_class))
			{
				
		?>
			<option value="<?php echo $rw_class['cid']; ?>"> <?php  echo $rw_class['class'];?></option>
			<?php	
			}
			
			?>
          </select>
          </td>
          </tr>
          <tr>
          <td width="26%" class="gred">Interest</td> <td colspan="6">
          <select name="interest">
           <?php
				 $att = $rmk_ft['inid'];
			if ($att == '')
			{
				?>
               <option value=""> ------------ Select Interest ------------</option>
                
			<?php
                }
                else
				{
					?>
				<option value="<?php echo $rmk_ft['inid'];?>"> <?php  echo $rmk_ft['interest'];?> </option>
            <?php
				}
          ?>
          <?php  
		  $qu_int = mysql_query("SELECT inid, interest from schoolinfo.interest_tb");
		  while($rw_int = mysql_fetch_array($qu_int))
		  {
		?>
			<option value="<?php echo $rw_int['inid']; ?>"> <?php echo $rw_int['interest']; ?> </option>
        <?php
          }
		  
		  ?>
          </select>
          </td>
          </tr>
          
          <tr>
          <td width="26%" class="gred">Classteacher's Remarks</td> <td colspan="6">
          
          <select name="teacher">
          <?php
				 $att = $rmk_ft['thid'];
			if ($att == '')
			{
				?>
                <option value=""> ------------ Classteacher's Remarks ------------</option>
                
			<?php
                }
                else
				{
					?>
				<option value="<?php echo $rmk_ft['thid'];?>"> <?php  echo $rmk_ft['remarks'];?> </option>
            <?php
				}
          ?>
          <?php  
		  $qu_rmk = mysql_query("SELECT thid, remarks from schoolinfo.teacher_comment  order by gd");
		  while($rw_rmk = mysql_fetch_array($qu_rmk))
		  {
		?>
			<option value="<?php echo $rw_rmk['thid']; ?>"> <?php echo $rw_rmk['remarks']; ?> </option>
        <?php
          }
		  
		  ?>
          </select>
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